import { describe, expect, it } from "vitest";
import { computeReviewStats, filterOwnerReviews, type OwnerReviewItem } from "./owner-reviews";

const SAMPLE_REVIEWS: OwnerReviewItem[] = [
  {
    id: "rev-1",
    propertyId: "p-1",
    rating: 5,
    body: "Kamar bersih, pemilik ramah, Wi-Fi kencang.",
    status: "PUBLISHED",
    createdAt: "2026-11-28T10:00:00.000Z",
    property: { id: "p-1", slug: "kos-melati", name: "Kos Melati Indah" },
    author: { id: "u-1", fullName: "Budi Santoso", avatarUrl: null },
  },
  {
    id: "rev-2",
    propertyId: "p-1",
    rating: 4,
    body: "Lokasi dekat kampus, parkir agak padat malam.",
    status: "PUBLISHED",
    createdAt: "2026-11-25T10:00:00.000Z",
    property: { id: "p-1", slug: "kos-melati", name: "Kos Melati Indah" },
    author: { id: "u-2", fullName: "Siti Aminah", avatarUrl: null },
  },
  {
    id: "rev-3",
    propertyId: "p-2",
    rating: 5,
    body: "Sangat nyaman dan tenang untuk kerja remote.",
    status: "PUBLISHED",
    createdAt: "2026-11-20T10:00:00.000Z",
    property: { id: "p-2", slug: "kos-anggrek", name: "Kos Anggrek" },
    author: { id: "u-3", fullName: "Dimas Putra", avatarUrl: null },
  },
];

describe("owner-reviews domain logic", () => {
  it("computes average rating, 5-star share, and star distribution", () => {
    const stats = computeReviewStats(SAMPLE_REVIEWS);
    expect(stats.total).toBe(3);
    expect(stats.averageRating).toBe(4.7);
    expect(stats.fiveStarCount).toBe(2);
    expect(stats.distribution).toEqual([
      { stars: 5, count: 2, percent: 67 },
      { stars: 4, count: 1, percent: 33 },
      { stars: 3, count: 0, percent: 0 },
      { stars: 2, count: 0, percent: 0 },
      { stars: 1, count: 0, percent: 0 },
    ]);
  });

  it("handles empty review lists without NaN", () => {
    expect(computeReviewStats([])).toEqual({
      total: 0,
      averageRating: 0,
      fiveStarCount: 0,
      distribution: [
        { stars: 5, count: 0, percent: 0 },
        { stars: 4, count: 0, percent: 0 },
        { stars: 3, count: 0, percent: 0 },
        { stars: 2, count: 0, percent: 0 },
        { stars: 1, count: 0, percent: 0 },
      ],
    });
  });

  it("filters by property, star rating, and text query", () => {
    expect(filterOwnerReviews(SAMPLE_REVIEWS, "p-1", "all", "").map((r) => r.id)).toEqual(["rev-1", "rev-2"]);
    expect(filterOwnerReviews(SAMPLE_REVIEWS, "all", "4", "").map((r) => r.id)).toEqual(["rev-2"]);
    expect(filterOwnerReviews(SAMPLE_REVIEWS, "all", "all", "remote").map((r) => r.id)).toEqual(["rev-3"]);
  });
});
