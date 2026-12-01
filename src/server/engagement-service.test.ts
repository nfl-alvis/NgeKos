import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@prisma/client";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    rentalAgreement: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    property: {
      findFirst: vi.fn(),
    },
    roomUnit: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    roomType: {
      findFirst: vi.fn(),
    },
    complaint: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    $transaction: vi.fn((callback) => callback(mockPrisma)),
  },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));

import { createComplaint, updateComplaint } from "./engagement-service";

describe("engagement-service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const tenant = { id: "tenant-1", role: "SEEKER", fullName: "Sari" } as unknown as Profile;
  const owner = { id: "owner-1", role: "OWNER", fullName: "Budi" } as unknown as Profile;

  it("excludes units with active agreements when fallback agreement creation resolves a room unit", async () => {
    mockPrisma.rentalAgreement.findFirst.mockResolvedValueOnce(null);
    mockPrisma.roomUnit.findFirst.mockResolvedValueOnce({ id: "unit-clean" });
    mockPrisma.rentalAgreement.create.mockResolvedValueOnce({ id: "ag-1", propertyId: "prop-1" });
    mockPrisma.complaint.create.mockResolvedValueOnce({ id: "cmp-1" });

    await createComplaint(tenant, {
      propertyId: "prop-1",
      category: "FACILITY",
      title: "AC bocor",
      description: "Air menetes dari unit AC kamar sejak tadi malam.",
    });

    expect(mockPrisma.roomUnit.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          propertyId: "prop-1",
          status: "AVAILABLE",
          deletedAt: null,
          agreements: { none: { status: "ACTIVE" } },
        }),
      }),
    );
  });

  it("uses shared pooler transaction timeouts on updateComplaint", async () => {
    mockPrisma.complaint.findUnique.mockResolvedValueOnce({
      id: "cmp-1",
      status: "OPEN",
      property: { ownerId: "owner-1" },
    });
    mockPrisma.complaint.update.mockResolvedValueOnce({ id: "cmp-1", status: "IN_PROGRESS" });

    await updateComplaint(owner, "cmp-1", "ACKNOWLEDGED", "Sedang dicek teknisi");

    expect(mockPrisma.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({ maxWait: 10_000, timeout: 20_000 }),
    );
  });
});
