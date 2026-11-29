import { describe, expect, it } from "vitest";
import { buildDashboardActivities, timeAgoKey } from "./dashboardActivity";

describe("dashboardActivity: real DB activity timeline & time formatting", () => {
  it("computes relative time keys accurately against real current date", () => {
    const now = new Date("2026-11-29T12:00:00.000Z");

    expect(timeAgoKey("2026-11-29T11:30:00.000Z", now)).toEqual({
      key: "today",
    });
    expect(timeAgoKey("2026-11-28T10:00:00.000Z", now)).toEqual({
      key: "yesterday",
    });
    expect(timeAgoKey("2026-11-26T12:00:00.000Z", now)).toEqual({
      key: "daysAgo",
      count: 3,
    });
    expect(timeAgoKey("2026-11-15T12:00:00.000Z", now)).toEqual({
      key: "weeksAgo",
      count: 2,
    });
    expect(timeAgoKey("2026-09-25T12:00:00.000Z", now)).toEqual({
      key: "monthsAgo",
      count: 2,
    });
  });

  it("derives sorted timeline events from real bookings, invoices, reviews, and favorites", () => {
    const activities = buildDashboardActivities({
      bookings: [
        {
          id: "b-1",
          code: "BK-01",
          status: "APPROVED_AWAITING_PAYMENT",
          propertyName: "Kost Melati",
          createdAt: "2026-11-28T08:00:00.000Z",
          updatedAt: "2026-11-29T09:00:00.000Z",
        },
      ],
      invoices: [
        {
          id: "inv-1",
          code: "INV-01",
          status: "PAID",
          propertyName: "Kost Melati",
          paidAt: "2026-11-29T10:00:00.000Z",
          createdAt: "2026-11-28T10:00:00.000Z",
        },
      ],
      favorites: [
        {
          slug: "kost-m",
          name: "Kost Mawar",
          createdAt: "2026-11-27T10:00:00.000Z",
        },
      ],
      reviews: [
        {
          id: "rev-1",
          propertyName: "Kost Melati",
          createdAt: "2026-11-29T11:00:00.000Z",
        },
      ],
    });

    expect(activities.map((a) => a.type)).toEqual([
      "review",
      "payment",
      "status",
      "favorite",
    ]);
    expect(activities[0]?.subject).toBe("Kost Melati");
    expect(activities[1]?.subject).toContain("INV-01");
  });
});
