import { describe, expect, it } from "vitest";
import {
  computeOwnerChartData,
  computeOwnerStarDistribution,
  summarizeOwnerRoomStatuses,
} from "./owner-dashboard-metrics";

describe("owner-dashboard-metrics: live DB derivations without mock data", () => {
  it("computes real review star histogram and returns zeroes when no reviews exist", () => {
    expect(computeOwnerStarDistribution([])).toEqual([
      { star: 5, count: 0, pct: 0 },
      { star: 4, count: 0, pct: 0 },
      { star: 3, count: 0, pct: 0 },
      { star: 2, count: 0, pct: 0 },
      { star: 1, count: 0, pct: 0 },
    ]);

    const dist = computeOwnerStarDistribution([
      { rating: 5 },
      { rating: 5 },
      { rating: 4 },
      { rating: 2 },
    ]);
    expect(dist).toEqual([
      { star: 5, count: 2, pct: 50 },
      { star: 4, count: 1, pct: 25 },
      { star: 3, count: 0, pct: 0 },
      { star: 2, count: 1, pct: 25 },
      { star: 1, count: 0, pct: 0 },
    ]);
  });

  it("aggregates monthly, weekly, and yearly revenue series from real PAID invoices", () => {
    const now = new Date("2026-11-29T12:00:00.000Z"); // Sunday
    const invoices = [
      { status: "PAID", amount: 2_000_000, paidAt: "2026-11-28T10:00:00.000Z" }, // Sat (day before)
      { status: "PAID", amount: 1_500_000, paidAt: "2026-11-29T08:00:00.000Z" }, // Sun (today)
      { status: "PAID", amount: 3_000_000, paidAt: "2025-05-10T08:00:00.000Z" }, // 2025
      { status: "ISSUED", amount: 5_000_000, dueDate: "2026-11-29T08:00:00.000Z" }, // Unpaid excluded
    ];

    const monthly = computeOwnerChartData(
      invoices,
      "monthly",
      ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
      now
    );
    expect(monthly[10]).toEqual({ label: "Nov", value: 3.5 }); // 3.5jt in Nov 2026
    expect(monthly[4]).toEqual({ label: "May", value: 0 }); // 2025 ignored in 2026 monthly series

    const weekly = computeOwnerChartData(
      invoices,
      "weekly",
      ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
      now
    );
    expect(weekly[5]).toEqual({ label: "Sat", value: 2 });
    expect(weekly[6]).toEqual({ label: "Sun", value: 1.5 });

    const yearly = computeOwnerChartData(
      invoices,
      "yearly",
      ["2022", "2023", "2024", "2025", "2026"],
      now
    );
    expect(yearly.find((y) => y.label === "2025")?.value).toBe(3);
    expect(yearly.find((y) => y.label === "2026")?.value).toBe(3.5);
  });

  it("summarizes live DB room unit statuses from owner property tree", () => {
    const summary = summarizeOwnerRoomStatuses({
      roomTypes: [
        {
          total: 3,
          available: 1,
          units: [
            { status: "OCCUPIED" },
            { status: "AVAILABLE" },
            { status: "RESERVED" },
          ],
        },
        {
          total: 2,
          available: 1,
          units: [{ status: "OCCUPIED" }, { status: "MAINTENANCE" }],
        },
      ],
    });

    expect(summary).toEqual({
      occupied: 2,
      available: 1,
      reserved: 1,
      repair: 1,
      total: 5,
      occupancyPct: 40,
    });
  });
});
