import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    booking: {
      findFirst: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
    },
    roomType: {
      findFirst: vi.fn(),
    },
    roomUnit: {
      findFirst: vi.fn(),
      updateMany: vi.fn(),
    },
    notification: {
      create: vi.fn(),
    },
    $transaction: vi.fn((callback) => callback(mockPrisma)),
  },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));

import type { Profile } from "@prisma/client";
import { createBooking, transitionBooking } from "./booking-service";

describe("booking-service: transitionBooking room allocation and transaction options", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const ownerProfile = {
    id: "owner-1",
    fullName: "Owner Demo",
    role: "OWNER",
  } as unknown as Profile;

  const pendingBooking = {
    id: "book-1",
    code: "BK-100",
    status: "PENDING" as const,
    applicantId: "seeker-1",
    propertyId: "prop-1",
    roomTypeId: "rt-1",
    roomUnitId: null,
    property: { ownerId: "owner-1", name: "Kost Songgolangit" },
  };

  it("passes extended pooler transaction timeouts and excludes units with active agreements on approval", async () => {
    mockPrisma.booking.findFirst.mockResolvedValueOnce(pendingBooking);
    mockPrisma.roomUnit.findFirst.mockResolvedValueOnce({ id: "unit-clean" });
    mockPrisma.roomUnit.updateMany.mockResolvedValueOnce({ count: 1 });
    mockPrisma.booking.update.mockResolvedValueOnce({
      ...pendingBooking,
      status: "APPROVED_AWAITING_PAYMENT",
      roomUnitId: "unit-clean",
      property: {
        id: "prop-1",
        slug: "kost",
        name: "Kost Songgolangit",
        city: "Malang",
        address: "Jl Test",
        ownerId: "owner-1",
        owner: { id: "owner-1", fullName: "Owner Demo", phone: null },
      },
      roomType: { id: "rt-1", name: "Deluxe", sizeM2: 18 },
      roomUnit: { id: "unit-clean", number: "D-03", status: "RESERVED" },
      applicant: { id: "seeker-1", fullName: "Seeker", email: "s@test.id", phone: null },
      history: [],
    });

    await transitionBooking(ownerProfile, "book-1", { status: "APPROVED_AWAITING_PAYMENT" });

    expect(mockPrisma.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({ maxWait: 10_000, timeout: 20_000 }),
    );
    expect(mockPrisma.roomUnit.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: "AVAILABLE",
          deletedAt: null,
          agreements: { none: { status: "ACTIVE" } },
        }),
      }),
    );
    expect(mockPrisma.roomUnit.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: "unit-clean",
          status: "AVAILABLE",
          agreements: { none: { status: "ACTIVE" } },
        }),
      }),
    );
  });

  it("rejects explicit roomUnitId selection in createBooking if the unit already has an active agreement", async () => {
    mockPrisma.roomType.findFirst.mockResolvedValueOnce({
      id: "rt-1",
      pricePerMonth: 1_500_000,
      property: { id: "prop-1", depositAmount: 500_000, ownerId: "owner-1", name: "Kost Songgolangit" },
    });
    mockPrisma.roomUnit.findFirst.mockResolvedValueOnce(null);

    const seekerProfile = { id: "seeker-1", fullName: "Seeker", role: "SEEKER" } as unknown as Profile;
    const futureDate = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

    await expect(
      createBooking(seekerProfile, {
        propertyId: "prop-1",
        roomTypeId: "11111111-1111-4111-8111-111111111111",
        roomUnitId: "22222222-2222-4222-8222-222222222222",
        startDate: futureDate,
        durationMonths: 1,
        billingCycle: "MONTHLY",
      }),
    ).rejects.toMatchObject({ status: 409, code: "ROOM_UNAVAILABLE" });

    expect(mockPrisma.roomUnit.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: "22222222-2222-4222-8222-222222222222",
          status: "AVAILABLE",
          deletedAt: null,
          agreements: { none: { status: "ACTIVE" } },
        }),
      }),
    );
  });
});
