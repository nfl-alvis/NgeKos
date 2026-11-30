import { computeOwnerStarDistribution } from "@/lib/owner-dashboard-metrics";

export interface OwnerReviewItem {
  id: string;
  propertyId: string;
  agreementId?: string;
  rating: number;
  body: string;
  status: string;
  createdAt: string;
  updatedAt?: string;
  property?: {
    id: string;
    slug: string;
    name: string;
  } | null;
  author?: {
    id: string;
    fullName?: string | null;
    avatarUrl?: string | null;
  } | null;
}

export interface StarBreakdownRow {
  stars: 5 | 4 | 3 | 2 | 1;
  count: number;
  percent: number;
}

export interface OwnerReviewStats {
  total: number;
  averageRating: number;
  fiveStarCount: number;
  distribution: StarBreakdownRow[];
}

/** Computes overall rating metrics and 5-to-1 star distribution across reviews. */
export function computeReviewStats(reviews: OwnerReviewItem[]): OwnerReviewStats {
  const distRows = computeOwnerStarDistribution(reviews);
  const total = reviews.length;
  const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
  const averageRating = total > 0 ? Math.round((sum / total) * 10) / 10 : 0;
  const fiveStarCount = distRows.find((r) => r.star === 5)?.count ?? 0;

  return {
    total,
    averageRating,
    fiveStarCount,
    distribution: distRows.map((row) => ({
      stars: row.star as 5 | 4 | 3 | 2 | 1,
      count: row.count,
      percent: row.pct,
    })),
  };
}

/** Filters owner reviews by property id, star rating ("all" | "5".."1"), and free-text query. */
export function filterOwnerReviews(
  reviews: OwnerReviewItem[],
  propertyId: string,
  ratingFilter: string,
  searchQuery: string
): OwnerReviewItem[] {
  const q = searchQuery.trim().toLowerCase();

  return reviews.filter((r) => {
    if (propertyId !== "all" && r.propertyId !== propertyId && r.property?.id !== propertyId) {
      return false;
    }
    if (ratingFilter !== "all" && String(Math.round(r.rating)) !== ratingFilter) {
      return false;
    }
    if (!q) return true;

    return [r.body, r.author?.fullName, r.property?.name]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(q);
  });
}

export async function fetchOwnerReviews(signal?: AbortSignal): Promise<OwnerReviewItem[]> {
  const res = await fetch("/api/reviews", { signal });
  if (!res.ok) {
    throw new Error("Gagal memuat ulasan & rating properti.");
  }
  const json = await res.json();
  return Array.isArray(json?.data) ? (json.data as OwnerReviewItem[]) : [];
}
