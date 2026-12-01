import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma, type Profile } from "@prisma/client";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    booking: {
      findFirst: vi.fn(),
    },
    $transaction: vi.fn((callback) => callback(mockPrisma)),
  },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/server/audit-service", () => ({ recordAuditLog: vi.fn() }));

import { createRefundRequest } from "./refund-service";

describe("refund-service: transaction options", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("passes Serializable isolation level and shared DB_TX_OPTIONS timeouts", async () => {
    mockPrisma.booking.findFirst.mockResolvedValueOnce(null);
    const seeker = { id: "s-1", role: "SEEKER", fullName: "Seeker" } as unknown as Profile;

    await expect(
      createRefundRequest(seeker, {
        bookingId: "b-missing",
        reason: "CANCELLED_BY_TENANT",
      }),
    ).rejects.toMatchObject({ status: 404, code: "BOOKING_NOT_FOUND" });

    expect(mockPrisma.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 10_000,
        timeout: 20_000,
      }),
    );
  });
});
