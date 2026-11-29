import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma, type Profile } from "@prisma/client";

const { mockPrisma, mockRequireUser } = vi.hoisted(() => ({
  mockPrisma: {
    profile: { groupBy: vi.fn() },
    roomUnit: { groupBy: vi.fn() },
    booking: { groupBy: vi.fn() },
    payment: { findMany: vi.fn() },
    invoice: { findMany: vi.fn() },
    propertyVerification: { count: vi.fn(), findMany: vi.fn() },
    payoutRequest: { aggregate: vi.fn() },
    refundRequest: { count: vi.fn() },
    report: { count: vi.fn(), findMany: vi.fn() },
    property: { findMany: vi.fn() },
  },
  mockRequireUser: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/server/auth", () => ({
  requireUser: mockRequireUser,
}));

import { GET as getAdminPayments } from "@/app/api/admin/payments/route";
import { GET as getAdminSummary } from "@/app/api/admin/summary/route";

describe("Admin Payments & Summary: persisted fee integrity", () => {
  const adminProfile = {
    id: "admin-1",
    role: "ADMIN",
    email: "admin@ngekost.id",
    fullName: "Admin",
  } as Profile;

  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireUser.mockResolvedValue({ profile: adminProfile });
  });

  it("GET /api/admin/payments returns persisted service fees for online rental payments and 0 fee for subscriptions & manual transfers", async () => {
    const now = new Date("2026-11-29T10:00:00Z");

    mockPrisma.payment.findMany.mockResolvedValue([
      {
        id: "p-book",
        midtransOrderId: "BOOK-BK-1-100",
        reference: "BOOK-BK-1-100",
        status: "VERIFIED",
        amount: new Prisma.Decimal(2_030_000),
        baseAmount: new Prisma.Decimal(2_000_000),
        feeRateBps: 150,
        feeAmount: new Prisma.Decimal(30_000),
        netAmount: new Prisma.Decimal(2_000_000),
        paymentType: "qris",
        method: "MIDTRANS",
        bookingId: "b-1",
        invoiceId: null,
        note: null,
        paidAt: now,
        createdAt: now,
        recordedBy: { fullName: "Budi", email: "budi@test.id" },
        booking: {
          code: "BK-1",
          applicant: { fullName: "Budi", email: "budi@test.id" },
          property: { name: "Kost Melati", slug: "kost-melati" },
        },
        invoice: null,
      },
      {
        id: "p-sub",
        midtransOrderId: "SUB-owner1-pro-100",
        reference: "SUB-owner1-pro-100",
        status: "VERIFIED",
        amount: new Prisma.Decimal(249_000),
        baseAmount: new Prisma.Decimal(249_000),
        feeRateBps: 0,
        feeAmount: new Prisma.Decimal(0),
        netAmount: new Prisma.Decimal(0),
        paymentType: "gopay",
        method: "MIDTRANS",
        bookingId: null,
        invoiceId: null,
        note: "Subscription activated: Professional (professional)",
        paidAt: now,
        createdAt: now,
        recordedBy: { fullName: "Ratri Owner", email: "owner@ngekost.id" },
        booking: null,
        invoice: null,
      },
      {
        id: "p-manual",
        midtransOrderId: null,
        reference: null,
        status: "VERIFIED",
        amount: new Prisma.Decimal(1_500_000),
        baseAmount: new Prisma.Decimal(1_500_000),
        feeRateBps: 0,
        feeAmount: new Prisma.Decimal(0),
        netAmount: new Prisma.Decimal(1_500_000),
        paymentType: null,
        method: "BANK_TRANSFER",
        bookingId: null,
        invoiceId: "inv-1",
        note: null,
        paidAt: now,
        createdAt: now,
        recordedBy: { fullName: "Ratri Owner", email: "owner@ngekost.id" },
        booking: null,
        invoice: {
          tenant: { fullName: "Siti", email: "siti@test.id" },
          property: { name: "Kost Melati", slug: "kost-melati" },
        },
      },
    ]);

    mockPrisma.invoice.findMany.mockResolvedValue([
      {
        id: "inv-unlinked",
        code: "INV-2611-UNLINKED",
        status: "PAID",
        amount: new Prisma.Decimal(1_000_000),
        paidAt: now,
        createdAt: now,
        tenant: { fullName: "Andi", email: "andi@test.id" },
        property: { name: "Kost Anggrek", slug: "kost-anggrek" },
        agreement: { booking: { code: "BK-99" } },
      },
    ]);

    const res = await getAdminPayments(new Request("http://localhost:3000/api/admin/payments"));
    expect(res.status).toBe(200);
    const json = await res.json();
    const rows = json.data as Array<Record<string, unknown>>;

    const bookRow = rows.find((r) => r.id === "BOOK-BK-1-100");
    expect(bookRow?.amount).toBe(2_030_000);
    expect(bookRow?.fee).toBe(30_000);

    const subRow = rows.find((r) => r.id === "SUB-owner1-pro-100");
    expect(subRow?.amount).toBe(249_000);
    expect(subRow?.fee).toBe(0);
    expect(subRow?.payer).toBe("Ratri Owner");

    const manualRow = rows.find((r) => r.id === "p-manual");
    expect(manualRow?.fee).toBe(0);

    const unlinkedInvRow = rows.find((r) => r.id === "INV-2611-UNLINKED");
    expect(unlinkedInvRow?.fee).toBe(0);
  });

  it("GET /api/admin/summary aggregates persisted fees accurately and tracks subscription revenue separately without 1.5% guess", async () => {
    const now = new Date("2026-11-29T10:00:00Z");

    mockPrisma.profile.groupBy.mockResolvedValue([]);
    mockPrisma.roomUnit.groupBy.mockResolvedValue([]);
    mockPrisma.booking.groupBy.mockResolvedValue([]);
    mockPrisma.propertyVerification.count.mockResolvedValue(0);
    mockPrisma.propertyVerification.findMany.mockResolvedValue([]);
    mockPrisma.payoutRequest.aggregate.mockResolvedValue({
      _count: { _all: 0 },
      _sum: { amount: 0 },
    });
    mockPrisma.refundRequest.count.mockResolvedValue(0);
    mockPrisma.report.count.mockResolvedValue(0);
    mockPrisma.report.findMany.mockResolvedValue([]);
    mockPrisma.property.findMany.mockResolvedValue([]);

    mockPrisma.payment.findMany.mockResolvedValue([
      {
        id: "p-book",
        midtransOrderId: "BOOK-BK-1-100",
        reference: "BOOK-BK-1-100",
        amount: new Prisma.Decimal(2_030_000),
        baseAmount: new Prisma.Decimal(2_000_000),
        feeRateBps: 150,
        feeAmount: new Prisma.Decimal(30_000),
        netAmount: new Prisma.Decimal(2_000_000),
        paymentType: "qris",
        method: "MIDTRANS",
        bookingId: "b-1",
        invoiceId: null,
        paidAt: now,
        settlementAt: now,
        createdAt: now,
        recordedBy: null,
        booking: {
          applicant: { fullName: "Budi", email: "budi@test.id" },
          property: { name: "Kost Melati" },
        },
        invoice: null,
      },
      {
        id: "p-sub",
        midtransOrderId: "SUB-owner1-pro-100",
        reference: "SUB-owner1-pro-100",
        amount: new Prisma.Decimal(249_000),
        baseAmount: new Prisma.Decimal(249_000),
        feeRateBps: 0,
        feeAmount: new Prisma.Decimal(0),
        netAmount: new Prisma.Decimal(0),
        paymentType: "gopay",
        method: "MIDTRANS",
        bookingId: null,
        invoiceId: null,
        paidAt: now,
        settlementAt: now,
        createdAt: now,
        recordedBy: { fullName: "Ratri Owner", email: "owner@ngekost.id" },
        booking: null,
        invoice: null,
      },
    ]);

    mockPrisma.invoice.findMany.mockResolvedValue([
      {
        id: "inv-manual",
        code: "INV-MANUAL-1",
        amount: new Prisma.Decimal(1_000_000),
        paidAt: now,
        createdAt: now,
        tenant: { fullName: "Andi", email: "andi@test.id" },
        property: { name: "Kost Anggrek" },
      },
    ]);

    const res = await getAdminSummary(new Request("http://localhost:3000/api/admin/summary"));
    expect(res.status).toBe(200);
    const json = await res.json();

    expect(json.data.kpis.grossRevenue).toBe(3_279_000);
    expect(json.data.kpis.totalFee).toBe(30_000);
    expect(json.data.kpis.subscriptionRevenue).toBe(249_000);
    expect(json.data.kpis.platformRevenue).toBe(279_000);
  });
});
