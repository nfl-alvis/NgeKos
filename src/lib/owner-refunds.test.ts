import { describe, expect, it } from "vitest";
import type { Booking } from "./data/types";
import {
  computeOwnerRefundSummary,
  filterOwnerRefunds,
  filterOwnerTerminationBookings,
  type OwnerRefundItem,
} from "./owner-refunds";

const SAMPLE_TERMINATIONS: Booking[] = [
  {
    id: "bk-1",
    code: "BK-TERM-1",
    propertySlug: "kos-melati",
    propertyName: "Kos Melati Indah",
    city: "Yogyakarta",
    roomType: "Deluxe",
    roomId: "room-1",
    roomNumber: "A-101",
    startDate: "2026-11-01",
    status: "active",
    applicantName: "Budi Santoso",
    applicantPhone: "08123",
    applicantEmail: "budi@test.id",
    createdAt: "2026-11-01",
    payDeadlineMin: 1440,
    usesDp: true,
    monthlyPrice: 1500000,
    terminationStatus: "REQUESTED",
    terminationRequestedBy: "TENANT",
    terminationRefundAmount: 1850000,
    timeline: [],
    payments: [],
  },
  {
    id: "bk-2",
    code: "BK-TERM-2",
    propertySlug: "kos-melati",
    propertyName: "Kos Melati Indah",
    city: "Yogyakarta",
    roomType: "Standard",
    roomId: "room-2",
    roomNumber: "A-102",
    startDate: "2026-10-01",
    status: "active",
    checkedOutAt: "2026-11-15",
    applicantName: "Rizky",
    applicantPhone: "08199",
    applicantEmail: "rizky@test.id",
    createdAt: "2026-10-01",
    payDeadlineMin: 1440,
    usesDp: true,
    monthlyPrice: 1200000,
    terminationStatus: "APPROVED",
    terminationRequestedBy: "TENANT",
    terminationRefundAmount: 1200000,
    timeline: [],
    payments: [],
  },
];

const SAMPLE_REFUNDS: OwnerRefundItem[] = [
  {
    id: "ref-1",
    bookingId: "BK-100",
    rawBookingId: "uuid-100",
    bookingStatus: "CANCELLED",
    propertyName: "Kos Melati Indah",
    propertySlug: "kos-melati",
    user: "Siti Aminah",
    userEmail: "siti@test.id",
    amount: 750000,
    reason: "Batal masuk karena jadwal kuliah berubah",
    status: "PENDING",
    uiStatus: "diajukan",
    requestedAt: "2026-11-29T10:00:00.000Z",
    rejectionReason: null,
    adminNote: null,
  },
  {
    id: "ref-2",
    bookingId: "BK-200",
    rawBookingId: "uuid-200",
    bookingStatus: "CANCELLED",
    propertyName: "Kos Anggrek",
    propertySlug: "kos-anggrek",
    user: "Andi",
    userEmail: "andi@test.id",
    amount: 1000000,
    reason: "Double transfer",
    status: "PROCESSED",
    uiStatus: "diproses",
    requestedAt: "2026-11-20T10:00:00.000Z",
    rejectionReason: null,
    adminNote: "Sudah ditransfer balik",
  },
];

describe("owner-refunds domain logic", () => {
  it("computes summary across early terminations and payment refunds", () => {
    expect(computeOwnerRefundSummary(SAMPLE_TERMINATIONS, SAMPLE_REFUNDS)).toEqual({
      pendingTerminationReviews: 1,
      approvedTerminations: 1,
      pendingPaymentRefunds: 1,
      processedPaymentRefunds: 1,
      totalSettledAmount: 2200000,
    });
  });

  it("filters payment refunds by status and query", () => {
    expect(filterOwnerRefunds(SAMPLE_REFUNDS, "PENDING", "").map((r) => r.id)).toEqual(["ref-1"]);
    expect(filterOwnerRefunds(SAMPLE_REFUNDS, "all", "double").map((r) => r.id)).toEqual(["ref-2"]);
    expect(filterOwnerRefunds(SAMPLE_REFUNDS, "all", "BK-100").map((r) => r.id)).toEqual(["ref-1"]);
  });

  it("prioritizes actionable early terminations first and filters by query", () => {
    const reversed = [SAMPLE_TERMINATIONS[1], SAMPLE_TERMINATIONS[0]];
    expect(filterOwnerTerminationBookings(reversed, "").map((b) => b.id)).toEqual(["bk-1", "bk-2"]);
    expect(filterOwnerTerminationBookings(reversed, "rizky").map((b) => b.id)).toEqual(["bk-2"]);
  });
});
