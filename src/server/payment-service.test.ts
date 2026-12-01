import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

const { mockPrisma } = vi.hoisted(() => {
  const models = {
    booking: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    invoice: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    payment: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    roomUnit: {
      findFirst: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    wallet: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    walletTransaction: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    subscription: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    subscriptionPlan: {
      findUnique: vi.fn(),
    },
    notification: {
      create: vi.fn(),
    },
    auditLog: {
      create: vi.fn(),
    },
  };
  return {
    mockPrisma: {
      ...models,
      $transaction: vi.fn(async (cb: (tx: typeof models) => Promise<unknown>) => cb(models)),
    },
  };
});

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));

import {
  settleBookingPayment,
  settleInvoicePayment,
  settleSubscriptionPayment,
  failInvoicePayment,
} from "./payment-service";

describe("payment-service: Mamikos service fee persistence & owner escrow isolation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("settleBookingPayment persists 1.5% service fee and holds ONLY 100% owner rent (excluding service fee) in escrow", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue({
      id: "book-1",
      code: "BK-001",
      status: "APPROVED_AWAITING_PAYMENT",
      roomUnitId: "unit-1",
      propertyId: "prop-1",
      applicantId: "tenant-1",
      monthlyPriceSnapshot: new Prisma.Decimal(2_000_000),
      depositSnapshot: null,
      checkedInAt: null,
      applicant: { fullName: "Budi Santoso" },
      property: { ownerId: "owner-1", name: "Kost Melati" },
    });

    mockPrisma.payment.findUnique.mockResolvedValue({
      id: "pay-1",
      status: "PENDING",
      amount: new Prisma.Decimal(2_030_000),
      baseAmount: new Prisma.Decimal(2_000_000),
      feeRateBps: 150,
      feeAmount: new Prisma.Decimal(30_000),
      netAmount: new Prisma.Decimal(2_000_000),
    });

    mockPrisma.booking.update.mockResolvedValue({});
    mockPrisma.roomUnit.update.mockResolvedValue({});
    mockPrisma.payment.update.mockResolvedValue({ id: "pay-1", status: "VERIFIED" });
    mockPrisma.wallet.findUnique.mockResolvedValue({
      id: "wallet-owner-1",
      profileId: "owner-1",
      balance: new Prisma.Decimal(0),
      heldBalance: new Prisma.Decimal(0),
    });
    mockPrisma.walletTransaction.findFirst.mockResolvedValue(null);
    mockPrisma.wallet.update.mockResolvedValue({ id: "wallet-owner-1", heldBalance: 2_000_000 });
    mockPrisma.walletTransaction.create.mockResolvedValue({ id: "wtx-1" });
    mockPrisma.notification.create.mockResolvedValue({ id: "notif-1" });
    mockPrisma.auditLog.create.mockResolvedValue({ id: "audit-1" });

    const res = await settleBookingPayment({
      bookingId: "book-1",
      amount: 2_030_000,
      midtransOrderId: "BOOK-BK-001-179500",
      paymentType: "qris",
      statusNote: "Verified",
      historyNote: "Lunas",
    });

    expect(res.settled).toBe(true);
    expect(res.alreadySettled).toBe(false);

    // Persisted fee breakdown on Payment
    expect(mockPrisma.payment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { midtransOrderId: "BOOK-BK-001-179500" },
        data: expect.objectContaining({
          status: "VERIFIED",
          amount: expect.anything(),
          baseAmount: expect.anything(),
          feeRateBps: 150,
          feeAmount: expect.anything(),
          netAmount: expect.anything(),
        }),
      })
    );

    const paymentUpdateArg = mockPrisma.payment.update.mock.calls[0]?.[0]?.data;
    expect(Number(paymentUpdateArg.amount)).toBe(2_030_000);
    expect(Number(paymentUpdateArg.baseAmount)).toBe(2_000_000);
    expect(Number(paymentUpdateArg.feeAmount)).toBe(30_000);
    expect(Number(paymentUpdateArg.netAmount)).toBe(2_000_000);

    // Escrow holds ONLY 2_000_000 (owner's rent), NOT 2_030_000!
    expect(mockPrisma.wallet.update).toHaveBeenCalledWith({
      where: { id: "wallet-owner-1" },
      data: { heldBalance: { increment: 2_000_000 } },
    });
    expect(mockPrisma.walletTransaction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          walletId: "wallet-owner-1",
          amount: 2_000_000,
          type: "EARNING_HOLD",
          status: "PENDING",
          referenceId: "book-1",
        }),
      })
    );
  });

  it("settleInvoicePayment marks invoice PAID, persists 1.5% service fee, and holds 100% invoice rent in H+1 escrow", async () => {
    mockPrisma.invoice.findUnique.mockResolvedValue({
      id: "inv-1",
      code: "INV-2611-XYZ",
      status: "ISSUED",
      amount: new Prisma.Decimal(1_000_000),
      tenantId: "tenant-1",
      propertyId: "prop-1",
      tenant: { fullName: "Siti Aminah" },
      property: { ownerId: "owner-1", name: "Kost Putri" },
    });

    mockPrisma.payment.findUnique.mockResolvedValue({
      id: "pay-inv-1",
      status: "PENDING",
      amount: new Prisma.Decimal(1_015_000),
      baseAmount: new Prisma.Decimal(1_000_000),
      feeRateBps: 150,
      feeAmount: new Prisma.Decimal(15_000),
      netAmount: new Prisma.Decimal(1_000_000),
    });

    mockPrisma.invoice.update.mockResolvedValue({ id: "inv-1", status: "PAID" });
    mockPrisma.payment.update.mockResolvedValue({ id: "pay-inv-1", status: "VERIFIED" });
    mockPrisma.wallet.findUnique.mockResolvedValue({
      id: "wallet-owner-1",
      profileId: "owner-1",
      balance: new Prisma.Decimal(0),
      heldBalance: new Prisma.Decimal(0),
    });
    mockPrisma.walletTransaction.findFirst.mockResolvedValue(null);
    mockPrisma.wallet.update.mockResolvedValue({ id: "wallet-owner-1", heldBalance: 1_000_000 });
    mockPrisma.walletTransaction.create.mockResolvedValue({ id: "wtx-inv-1" });
    mockPrisma.notification.create.mockResolvedValue({ id: "notif-inv-1" });
    mockPrisma.auditLog.create.mockResolvedValue({ id: "audit-inv-1" });

    const result = await settleInvoicePayment({
      invoiceId: "inv-1",
      amount: 1_015_000,
      midtransOrderId: "INV-inv-1-179500",
      paymentType: "qris",
      statusNote: "Invoice paid via Midtrans",
    });

    expect(result.settled).toBe(true);
    expect(result.alreadySettled).toBe(false);
    expect(result.invoiceId).toBe("inv-1");

    expect(mockPrisma.invoice.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "inv-1" },
        data: expect.objectContaining({
          status: "PAID",
          paidAt: expect.any(Date),
        }),
      })
    );

    const paymentArg = mockPrisma.payment.update.mock.calls[0]?.[0]?.data;
    expect(Number(paymentArg.amount)).toBe(1_015_000);
    expect(Number(paymentArg.baseAmount)).toBe(1_000_000);
    expect(Number(paymentArg.feeAmount)).toBe(15_000);
    expect(paymentArg.feeRateBps).toBe(150);
    expect(Number(paymentArg.netAmount)).toBe(1_000_000);

    // Escrow must receive 1_000_000 with payoutEligibleAt set ~24 hours from settlement
    expect(mockPrisma.wallet.update).toHaveBeenCalledWith({
      where: { id: "wallet-owner-1" },
      data: { heldBalance: { increment: 1_000_000 } },
    });
    const wtxArg = mockPrisma.walletTransaction.create.mock.calls[0]?.[0]?.data;
    expect(wtxArg.amount).toBe(1_000_000);
    expect(wtxArg.referenceId).toBe("inv-1");
    expect(wtxArg.payoutEligibleAt).toBeInstanceOf(Date);
    expect(wtxArg.payoutEligibleAt.getTime() - Date.now()).toBeGreaterThan(23 * 60 * 60 * 1000);
  });

  it("settleInvoicePayment is idempotent when invoice & payment are already settled", async () => {
    mockPrisma.invoice.findUnique.mockResolvedValue({
      id: "inv-1",
      code: "INV-2611-XYZ",
      status: "PAID",
      amount: new Prisma.Decimal(1_000_000),
      tenantId: "tenant-1",
      propertyId: "prop-1",
      tenant: { fullName: "Siti Aminah" },
      property: { ownerId: "owner-1", name: "Kost Putri" },
    });
    mockPrisma.payment.findUnique.mockResolvedValue({
      id: "pay-inv-1",
      status: "VERIFIED",
    });

    const result = await settleInvoicePayment({
      invoiceId: "inv-1",
      amount: 1_015_000,
      midtransOrderId: "INV-inv-1-179500",
    });

    expect(result.settled).toBe(true);
    expect(result.alreadySettled).toBe(true);
    expect(mockPrisma.wallet.update).not.toHaveBeenCalled();
  });

  it("settleSubscriptionPayment explicitly stores 0% service fee commission", async () => {
    mockPrisma.payment.findUnique.mockResolvedValue({
      id: "pay-sub-1",
      status: "PENDING",
      amount: new Prisma.Decimal(249_000),
      recordedById: "owner-1",
    });
    mockPrisma.subscriptionPlan.findUnique.mockResolvedValue({
      id: "plan-pro",
      code: "professional",
      name: "Professional",
      priceMonthly: new Prisma.Decimal(249_000),
    });
    mockPrisma.subscription.findFirst.mockResolvedValue({
      id: "sub-1",
      ownerId: "owner-1",
      status: "TRIAL",
    });
    mockPrisma.subscription.update.mockResolvedValue({ id: "sub-1", status: "ACTIVE" });
    mockPrisma.payment.update.mockResolvedValue({ id: "pay-sub-1", status: "VERIFIED" });
    mockPrisma.auditLog.create.mockResolvedValue({ id: "audit-sub" });

    const res = await settleSubscriptionPayment({
      orderId: "SUB-owner123-professional-179500",
      amount: 249_000,
      paymentType: "gopay",
    });

    expect(res.settled).toBe(true);
    const payArg = mockPrisma.payment.update.mock.calls[0]?.[0]?.data;
    expect(payArg.feeRateBps).toBe(0);
    expect(Number(payArg.feeAmount)).toBe(0);
    expect(Number(payArg.netAmount)).toBe(0);
    expect(Number(payArg.baseAmount)).toBe(249_000);
    expect(mockPrisma.wallet.update).not.toHaveBeenCalled();
  });

  it("failInvoicePayment marks pending invoice payment FAILED cleanly", async () => {
    mockPrisma.payment.findUnique.mockResolvedValue({
      id: "pay-inv-1",
      status: "PENDING",
    });
    mockPrisma.payment.update.mockResolvedValue({ id: "pay-inv-1", status: "FAILED" });

    await failInvoicePayment("inv-1", "INV-inv-1-179500", "expire");

    expect(mockPrisma.payment.update).toHaveBeenCalledWith({
      where: { id: "pay-inv-1" },
      data: {
        status: "FAILED",
        note: "Midtrans invoice transaction expire",
      },
    });
  });

  it("settleBookingPayment passes pooler TX options and excludes units with active agreements when picking fallback unit", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue({
      id: "book-2",
      code: "BK-002",
      status: "APPROVED_AWAITING_PAYMENT",
      roomUnitId: null,
      propertyId: "prop-1",
      roomTypeId: "rt-1",
      applicantId: "tenant-1",
      monthlyPriceSnapshot: new Prisma.Decimal(2_000_000),
      depositSnapshot: null,
      checkedInAt: null,
      applicant: { fullName: "Budi Santoso" },
      property: { ownerId: "owner-1", name: "Kost Melati" },
    });
    mockPrisma.roomUnit.findFirst.mockResolvedValue({ id: "unit-clean-2" });
    mockPrisma.roomUnit.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.booking.update.mockResolvedValue({});
    mockPrisma.payment.findUnique.mockResolvedValue(null);
    mockPrisma.payment.create.mockResolvedValue({ id: "pay-2" });
    mockPrisma.wallet.findUnique.mockResolvedValue({ id: "w-1" });
    mockPrisma.walletTransaction.findFirst.mockResolvedValue(null);
    mockPrisma.wallet.update.mockResolvedValue({});
    mockPrisma.walletTransaction.create.mockResolvedValue({});
    mockPrisma.auditLog.create.mockResolvedValue({ id: "aud-2" });

    await settleBookingPayment({
      bookingId: "book-2",
      amount: 2_030_000,
      midtransOrderId: "BOOK-book-2-1",
      statusNote: "Lunas",
      historyNote: "Pembayaran terkonfirmasi",
    });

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
          id: "unit-clean-2",
          status: "AVAILABLE",
          deletedAt: null,
          agreements: { none: { status: "ACTIVE" } },
        }),
        data: { status: "OCCUPIED" },
      }),
    );
  });

  it("settleBookingPayment rejects when atomic fallback unit claim loses a race (count = 0)", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue({
      id: "book-3",
      code: "BK-003",
      status: "APPROVED_AWAITING_PAYMENT",
      roomUnitId: null,
      propertyId: "prop-1",
      roomTypeId: "rt-1",
      applicantId: "tenant-1",
      monthlyPriceSnapshot: new Prisma.Decimal(2_000_000),
      depositSnapshot: null,
      checkedInAt: null,
      applicant: { fullName: "Budi Santoso" },
      property: { ownerId: "owner-1", name: "Kost Melati" },
    });
    mockPrisma.roomUnit.findFirst.mockResolvedValue({ id: "unit-raced" });
    mockPrisma.roomUnit.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      settleBookingPayment({
        bookingId: "book-3",
        amount: 2_030_000,
        midtransOrderId: "BOOK-book-3-1",
        statusNote: "Lunas",
        historyNote: "Pembayaran terkonfirmasi",
      }),
    ).rejects.toMatchObject({ status: 409, code: "ROOM_UNAVAILABLE" });
  });

  it("settleBookingPayment settles cleanly when no fallback room unit is available", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue({
      id: "book-4",
      code: "BK-004",
      status: "APPROVED_AWAITING_PAYMENT",
      roomUnitId: null,
      propertyId: "prop-1",
      roomTypeId: "rt-1",
      applicantId: "tenant-2",
      monthlyPriceSnapshot: new Prisma.Decimal(2_000_000),
      depositSnapshot: null,
      checkedInAt: null,
      applicant: { fullName: "Siti" },
      property: { ownerId: "owner-1", name: "Kost Melati" },
    });
    mockPrisma.roomUnit.findFirst.mockResolvedValueOnce(null);
    mockPrisma.booking.update.mockResolvedValue({});
    mockPrisma.payment.findUnique.mockResolvedValue(null);
    mockPrisma.payment.create.mockResolvedValue({ id: "pay-4" });
    mockPrisma.wallet.findUnique.mockResolvedValue({ id: "w-1" });
    mockPrisma.walletTransaction.findFirst.mockResolvedValue(null);
    mockPrisma.wallet.update.mockResolvedValue({});
    mockPrisma.walletTransaction.create.mockResolvedValue({});
    mockPrisma.auditLog.create.mockResolvedValue({ id: "aud-4" });

    const res = await settleBookingPayment({
      bookingId: "book-4",
      amount: 2_030_000,
      midtransOrderId: "BOOK-book-4-1",
      statusNote: "Lunas",
      historyNote: "Pembayaran terkonfirmasi",
    });

    expect(res.settled).toBe(true);
    expect(mockPrisma.roomUnit.updateMany).not.toHaveBeenCalled();
    expect(mockPrisma.booking.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ roomUnitId: null }),
      }),
    );
  });
});
