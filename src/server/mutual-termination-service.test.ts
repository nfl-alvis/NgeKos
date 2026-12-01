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
    walletTransaction: {
      findFirst: vi.fn(),
    },
    notification: {
      create: vi.fn(),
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
import {
  requestTermination,
  confirmTermination,
} from "./mutual-termination-service";

describe("mutual-termination-service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const tenantProfile = {
    id: "p-tenant",
    fullName: "Penyewa Budi",
    role: "SEEKER" as const,
  } as unknown as Profile;

  const ownerProfile = {
    id: "p-owner",
    fullName: "Pemilik Kos",
    role: "OWNER" as const,
  } as unknown as Profile;

  const sampleBooking = {
    id: "b-1",
    code: "BK-123",
    status: "ACTIVE" as const,
    applicantId: "p-tenant",
    propertyId: "prop-1",
    roomUnitId: "unit-1",
    startDate: new Date("2026-11-01T00:00:00.000Z"),
    durationMonths: 1,
    monthlyPriceSnapshot: 1500000,
    depositSnapshot: 500000,
    terminationStatus: "NONE",
    property: { ownerId: "p-owner", name: "Kos Mawar" },
  };

  describe("requestTermination", () => {
    it("submits termination request by tenant with reason and calculated refund", async () => {
      mockPrisma.booking.findFirst.mockResolvedValueOnce(sampleBooking);
      mockPrisma.booking.update.mockResolvedValueOnce({
        ...sampleBooking,
        terminationStatus: "REQUESTED",
        terminationRequestedBy: "TENANT",
        terminationReason: "Pindah kerja ke kota lain",
      });

      const res = await requestTermination({
        bookingId: "b-1",
        profile: tenantProfile,
        reason: "Pindah kerja ke kota lain",
      });

      expect(res.terminationStatus).toBe("REQUESTED");
      expect(mockPrisma.booking.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "b-1" },
          data: expect.objectContaining({
            terminationStatus: "REQUESTED",
            terminationRequestedBy: "TENANT",
            terminationReason: "Pindah kerja ke kota lain",
          }),
        })
      );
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

    it("notifies tenant when owner submits termination request", async () => {
      mockPrisma.booking.findFirst.mockResolvedValueOnce(sampleBooking);
      mockPrisma.booking.update.mockResolvedValueOnce({
        ...sampleBooking,
        terminationStatus: "REQUESTED",
        terminationRequestedBy: "OWNER",
        terminationReason: "Renovasi besar unit kamar",
      });

      const res = await requestTermination({
        bookingId: "b-1",
        profile: ownerProfile,
        reason: "Renovasi besar unit kamar",
      });

      expect(res.terminationRequestedBy).toBe("OWNER");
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

  describe("confirmTermination", () => {
    it("approves termination request and credits refund to tenant wallet", async () => {
      const requestedBooking = {
        ...sampleBooking,
        terminationStatus: "REQUESTED",
        terminationRequestedBy: "TENANT",
        terminationReason: "Pindah kerja",
        terminationRefundAmount: 1200000,
      };

      mockPrisma.booking.findFirst.mockResolvedValueOnce(requestedBooking);
      mockPrisma.booking.update.mockResolvedValueOnce({
        ...requestedBooking,
        status: "COMPLETED",
        terminationStatus: "APPROVED",
      });

      const res = await confirmTermination({
        bookingId: "b-1",
        profile: ownerProfile, // owner confirms tenant's request
        action: "APPROVE",
      });

      expect(res.status).toBe("COMPLETED");
      expect(mockPrisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
        timeout: 20000,
        maxWait: 10000,
      });
      expect(mockCreditWallet).toHaveBeenCalledWith(
        expect.objectContaining({
          profileId: "p-tenant",
          amount: 1200000,
          type: "RENT_REFUND",
          referenceId: "b-1",
          tx: mockPrisma,
        })
      );
      expect(mockPrisma.roomUnit.update).toHaveBeenCalledWith({
        where: { id: "unit-1" },
        data: { status: "AVAILABLE" },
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

    it("skips duplicate RENT_REFUND credit when refund transaction already exists", async () => {
      const requestedBooking = {
        ...sampleBooking,
        terminationStatus: "REQUESTED",
        terminationRequestedBy: "TENANT",
        terminationReason: "Pindah kerja",
        terminationRefundAmount: 7700000,
        agreement: { id: "agr-1" },
      };

      mockPrisma.booking.findFirst.mockResolvedValueOnce(requestedBooking);
      mockPrisma.booking.update.mockResolvedValueOnce({
        ...requestedBooking,
        status: "COMPLETED",
        terminationStatus: "APPROVED",
      });
      mockPrisma.walletTransaction.findFirst.mockResolvedValueOnce({ id: "existing-refund" });

      const res = await confirmTermination({
        bookingId: "b-1",
        profile: ownerProfile,
        action: "APPROVE",
      });

      expect(res.status).toBe("COMPLETED");
      expect(mockCreditWallet).not.toHaveBeenCalled();
      expect(mockPrisma.rentalAgreement.update).toHaveBeenCalledWith({
        where: { id: "agr-1" },
        data: expect.objectContaining({ status: "TERMINATED" }),
      });
    });

    it("notifies owner when tenant approves owner-initiated termination request", async () => {
      const ownerReqBooking = {
        ...sampleBooking,
        terminationStatus: "REQUESTED",
        terminationRequestedBy: "OWNER",
        terminationReason: "Renovasi unit",
        terminationRefundAmount: 1000000,
      };

      mockPrisma.booking.findFirst.mockResolvedValueOnce(ownerReqBooking);
      mockPrisma.booking.update.mockResolvedValueOnce({
        ...ownerReqBooking,
        status: "COMPLETED",
        terminationStatus: "APPROVED",
      });

      const res = await confirmTermination({
        bookingId: "b-1",
        profile: tenantProfile,
        action: "APPROVE",
      });

      expect(res.status).toBe("COMPLETED");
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

    it("notifies tenant with reason when owner rejects termination request", async () => {
      const requestedBooking = {
        ...sampleBooking,
        terminationStatus: "REQUESTED",
        terminationRequestedBy: "TENANT",
        terminationReason: "Pindah",
        terminationRefundAmount: 900000,
      };

      mockPrisma.booking.findFirst.mockResolvedValueOnce(requestedBooking);
      mockPrisma.booking.update.mockResolvedValueOnce({
        ...requestedBooking,
        terminationStatus: "REJECTED",
      });

      const res = await confirmTermination({
        bookingId: "b-1",
        profile: ownerProfile,
        action: "REJECT",
        rejectionReason: "Kontrak minimal belum terpenuhi",
      });

      expect(res.terminationStatus).toBe("REJECTED");
      expect(mockPrisma.$transaction).toHaveBeenCalledWith(
        expect.any(Function),
        expect.objectContaining({ maxWait: 10_000, timeout: 20_000 }),
      );
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            profileId: "p-tenant",
            type: "BOOKING",
            linkUrl: "/tenant/contract",
            body: expect.stringContaining("Kontrak minimal belum terpenuhi"),
          }),
        })
      );
    });

    it("rejects confirmation if the same requester attempts to approve", async () => {
      const requestedBooking = {
        ...sampleBooking,
        terminationStatus: "REQUESTED",
        terminationRequestedBy: "TENANT",
      };

      mockPrisma.booking.findFirst.mockResolvedValueOnce(requestedBooking);

      await expect(
        confirmTermination({
          bookingId: "b-1",
          profile: tenantProfile, // same requester!
          action: "APPROVE",
        })
      ).rejects.toThrow();
    });
  });
});
