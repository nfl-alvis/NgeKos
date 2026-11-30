import { describe, expect, it } from "vitest";
import type { Booking } from "@/lib/data/types";
import {
  computeOwnerBookingCounts,
  filterOwnerBookings,
  needsOwnerAttention,
  needsOwnerTerminationReview,
  needsTenantTerminationReview,
} from "./owner-bookings";

function makeBooking(overrides: Partial<Booking> = {}): Booking {
  return {
    id: "bk-uuid-1",
    code: "BK-261130-001",
    propertySlug: "kost-melati",
    propertyName: "Kos Melati Indah",
    city: "Malang",
    roomType: "Deluxe",
    roomId: "rt-1",
    roomNumber: "D-01",
    startDate: "2026-12-01",
    status: "active",
    applicantName: "Jack Kahuna",
    applicantPhone: "08123456789",
    applicantEmail: "jack@example.com",
    createdAt: "2026-11-30T10:00:00.000Z",
    payDeadlineMin: 1440,
    usesDp: false,
    monthlyPrice: 2000000,
    timeline: [],
    payments: [],
    ...overrides,
  };
}

describe("owner-bookings deep module", () => {
  const sampleList: Booking[] = [
    makeBooking({ id: "b-1", code: "BK-1", status: "pending", applicantName: "Alya Putri", applicantEmail: "alya@example.com" }),
    makeBooking({ id: "b-2", code: "BK-2", status: "approved-awaiting-payment", applicantName: "Budi Santoso" }),
    makeBooking({
      id: "b-3",
      code: "BK-3",
      status: "active",
      applicantName: "Jack Kahuna",
      roomNumber: "S-01",
      propertyName: "D'Paragon Songgolangit",
      terminationStatus: "REQUESTED",
      terminationRequestedBy: "TENANT",
    }),
    makeBooking({
      id: "b-4",
      code: "BK-4",
      status: "active",
      applicantName: "Ret2Sleep",
      terminationStatus: "NONE",
    }),
    makeBooking({ id: "b-5", code: "BK-5", status: "cancelled", applicantName: "Nabila" }),
  ];

  it("identifies tenant termination vs owner termination requests accurately", () => {
    const tenantReq = makeBooking({
      status: "active",
      terminationStatus: "REQUESTED",
      terminationRequestedBy: "TENANT",
    });
    const ownerReq = makeBooking({
      status: "active",
      terminationStatus: "REQUESTED",
      terminationRequestedBy: "OWNER",
    });

    expect(needsOwnerTerminationReview(tenantReq)).toBe(true);
    expect(needsOwnerAttention(tenantReq)).toBe(true);
    expect(needsTenantTerminationReview(tenantReq)).toBe(false);

    expect(needsOwnerTerminationReview(ownerReq)).toBe(false);
    expect(needsTenantTerminationReview(ownerReq)).toBe(true);
  });

  it("computes counts for every owner booking filter category", () => {
    expect(computeOwnerBookingCounts(sampleList)).toEqual({
      total: 5,
      pending: 1,
      processing: 1,
      attention: 1,
      done: 2,
      rejected: 1,
    });
  });

  it("filters by status category and case-insensitive search across name, code, property, and room", () => {
    expect(filterOwnerBookings(sampleList, "attention", "").map((b) => b.id)).toEqual(["b-3"]);
    expect(filterOwnerBookings(sampleList, "rejected", "").map((b) => b.id)).toEqual(["b-5"]);
    expect(filterOwnerBookings(sampleList, "all", "songgolangit").map((b) => b.id)).toEqual(["b-3"]);
    expect(filterOwnerBookings(sampleList, "all", "bk-2").map((b) => b.id)).toEqual(["b-2"]);
    expect(filterOwnerBookings(sampleList, "pending", "jack")).toEqual([]);
  });
});
