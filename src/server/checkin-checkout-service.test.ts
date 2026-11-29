import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockPrisma, mockCreditWallet } = vi.hoisted(() => ({
  mockPrisma: {
    booking: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    roomUnit: {
      update: vi.fn(),
    },
    rentalAgreement: {
      update: vi.fn(),
    },
    notification: {
      create: vi.fn(),
    },
    profile: {
      findUnique: vi.fn(),
    },
    $transaction: vi.fn((callback) => callback(mockPrisma)),
  },
  mockCreditWallet: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/server/wallet-service", () => ({ creditWallet: mockCreditWallet }));
vi.mock("@/server/audit-service", () => ({ recordAuditLog: vi.fn() }));
vi.mock("@/server/telegram-service", () => ({
  isTelegramConfigured: vi.fn(() => false),
  sendTelegramMessage: vi.fn(),
}));

import type { Profile } from "@prisma/client";
import { tenantRequestCheckOut, ownerConfirmCheckOut } from "./checkin-checkout-service";

describe("checkin-checkout-service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const tenantProfile = {
    id: "p-tenant",
    fullName: "Penyewa Sari",
    role: "SEEKER" as const,
  } as unknown as Profile;

  const ownerProfile = {
    id: "p-owner",
    fullName: "Pemilik Ratri",
    role: "OWNER" as const,
  } as unknown as Profile;

  const activeCheckedInBooking = {
    id: "b-1",
    code: "BK-CO-1",
    status: "ACTIVE" as const,
    applicantId: "p-tenant",
    propertyId: "prop-1",
    roomUnitId: "unit-1",
    checkedInAt: new Date("2026-11-01T00:00:00.000Z"),
    checkOutRequestedAt: null,
    checkedOutAt: null,
    property: { ownerId: "p-owner", name: "Kos Melati" },
    roomUnit: { id: "unit-1", number: "A-101" },
    agreement: { id: "agr-1" },
  };

  it("notifies property owner when tenant submits check-out request", async () => {
    mockPrisma.booking.findFirst.mockResolvedValueOnce(activeCheckedInBooking);
    mockPrisma.booking.update.mockResolvedValueOnce({
      ...activeCheckedInBooking,
      checkOutRequestedAt: new Date(),
    });

    await tenantRequestCheckOut({
      bookingId: "b-1",
      profile: tenantProfile,
      checkOutNotes: "Kunci dititipkan di resepsionis",
    });

    expect(mockPrisma.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          profileId: "p-owner",
          type: "BOOKING",
          linkUrl: "/owner/bookings",
        }),
      })
    );
  });

  it("notifies tenant when owner confirms check-out", async () => {
    mockPrisma.booking.findFirst.mockResolvedValueOnce({
      ...activeCheckedInBooking,
      checkOutRequestedAt: new Date("2026-11-28T00:00:00.000Z"),
    });
    mockPrisma.booking.update.mockResolvedValueOnce({
      ...activeCheckedInBooking,
      status: "COMPLETED",
      checkedOutAt: new Date(),
    });

    await ownerConfirmCheckOut({
      bookingId: "b-1",
      profile: ownerProfile,
      inspectionNotes: "Kamar bersih dan lengkap",
      depositRefundAmount: 500000,
    });

    expect(mockPrisma.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          profileId: "p-tenant",
          type: "BOOKING",
          linkUrl: "/tenant/contract",
        }),
      })
    );
  });
});
