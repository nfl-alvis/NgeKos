import { describe, expect, it } from "vitest";
import {
  computeAnnouncementSummary,
  filterOwnerAnnouncements,
  formatAnnouncementExpiryIso,
  isAnnouncementActive,
  type OwnerAnnouncementItem,
} from "./owner-announcements";

const NOW = new Date("2026-11-30T12:00:00.000Z").getTime();

const SAMPLE_ANNOUNCEMENTS: OwnerAnnouncementItem[] = [
  {
    id: "ann-1",
    title: "Pembersihan Toren Air",
    body: "Air dimatikan pukul 09.00-11.00 WIB besok.",
    publishedAt: "2026-11-29T08:00:00.000Z",
    expiresAt: "2026-12-05T23:59:59.000Z",
    createdAt: "2026-11-29T08:00:00.000Z",
    property: { id: "p-1", name: "Kos Melati Indah", slug: "kos-melati" },
    _count: { reads: 4 },
  },
  {
    id: "ann-2",
    title: "Parkir Motor Rapi",
    body: "Harap parkir di garis putih area timur.",
    publishedAt: "2026-11-10T08:00:00.000Z",
    expiresAt: null,
    createdAt: "2026-11-10T08:00:00.000Z",
    property: { id: "p-2", name: "Kos Anggrek", slug: "kos-anggrek" },
    _count: { reads: 2 },
  },
  {
    id: "ann-3",
    title: "Jadwal Fogging November",
    body: "Fogging dilakukan sore hari.",
    publishedAt: "2026-11-01T08:00:00.000Z",
    expiresAt: "2026-11-20T23:59:59.000Z",
    createdAt: "2026-11-01T08:00:00.000Z",
    property: { id: "p-1", name: "Kos Melati Indah", slug: "kos-melati" },
    _count: { reads: 7 },
  },
];

describe("owner-announcements domain logic", () => {
  it("determines active vs expired status relative to current timestamp", () => {
    expect(isAnnouncementActive(SAMPLE_ANNOUNCEMENTS[0], NOW)).toBe(true);
    expect(isAnnouncementActive(SAMPLE_ANNOUNCEMENTS[1], NOW)).toBe(true);
    expect(isAnnouncementActive(SAMPLE_ANNOUNCEMENTS[2], NOW)).toBe(false);
  });

  it("formats optional YYYY-MM-DD expiry input into valid UTC end-of-day ISO string", () => {
    expect(formatAnnouncementExpiryIso("")).toBeUndefined();
    expect(formatAnnouncementExpiryIso("   ")).toBeUndefined();
    expect(formatAnnouncementExpiryIso("invalid-date")).toBeUndefined();
    expect(formatAnnouncementExpiryIso("2026-12-31")).toBe("2026-12-31T23:59:59.000Z");
  });

  it("computes counts and total reads and filters by property, status, and query", () => {
    expect(computeAnnouncementSummary(SAMPLE_ANNOUNCEMENTS, NOW)).toEqual({
      total: 3,
      active: 2,
      expired: 1,
      totalReads: 13,
    });
    expect(filterOwnerAnnouncements(SAMPLE_ANNOUNCEMENTS, "all", "expired", "", NOW).map((a) => a.id)).toEqual([
      "ann-3",
    ]);
    expect(filterOwnerAnnouncements(SAMPLE_ANNOUNCEMENTS, "kos-melati", "active", "toren", NOW).map((a) => a.id)).toEqual([
      "ann-1",
    ]);
  });
});
