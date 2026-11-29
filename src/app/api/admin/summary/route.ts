import { requireUser } from "@/server/auth";
import { prisma } from "@/lib/prisma";
import { successResponse, withApi } from "@/server/http";
import {
  extractPaymentFeeFromRecord,
  type PaymentRevenueKind,
} from "@/lib/platform-fee";

export const maxDuration = 60;

export const GET = withApi(async () => {
  await requireUser(["ADMIN"]);

  const [
    roleCounts,
    roomStatusCounts,
    bookingStatusCounts,
    verifiedPayments,
    unlinkedPaidInvoices,
    pendingVerifCount,
    pendingVerifications,
    pendingPayoutAgg,
    pendingRefundCount,
    openReportsCount,
    openReports,
    topPropertiesRaw,
  ] = await Promise.all([
    prisma.profile.groupBy({
      by: ["role"],
      _count: { _all: true },
    }),
    prisma.roomUnit.groupBy({
      by: ["status"],
      where: { deletedAt: null },
      _count: { _all: true },
    }),
    prisma.booking.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
    prisma.payment.findMany({
      where: { status: "VERIFIED" },
      orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
      take: 300,
      select: {
        id: true,
        midtransOrderId: true,
        reference: true,
        amount: true,
        baseAmount: true,
        feeRateBps: true,
        feeAmount: true,
        netAmount: true,
        bookingId: true,
        invoiceId: true,
        note: true,
        paymentType: true,
        method: true,
        paidAt: true,
        settlementAt: true,
        createdAt: true,
        recordedBy: { select: { fullName: true, email: true } },
        booking: {
          select: {
            applicant: { select: { fullName: true, email: true } },
            property: { select: { name: true } },
          },
        },
        invoice: {
          select: {
            tenant: { select: { fullName: true, email: true } },
            property: { select: { name: true } },
          },
        },
      },
    }),
    prisma.invoice.findMany({
      where: { status: "PAID", payments: { none: {} } },
      orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
      take: 100,
      select: {
        id: true,
        code: true,
        amount: true,
        paidAt: true,
        createdAt: true,
        tenant: { select: { fullName: true, email: true } },
        property: { select: { name: true } },
      },
    }),
    prisma.propertyVerification.count({
      where: { decision: null },
    }),
    prisma.propertyVerification.findMany({
      where: { decision: null },
      orderBy: { submittedAt: "asc" },
      take: 4,
      select: {
        id: true,
        submittedAt: true,
        property: {
          select: {
            name: true,
            slug: true,
            city: true,
            owner: { select: { fullName: true, email: true } },
          },
        },
      },
    }),
    prisma.payoutRequest.aggregate({
      where: { status: "PENDING" },
      _count: { _all: true },
      _sum: { amount: true },
    }),
    prisma.refundRequest.count({
      where: { status: "PENDING" },
    }),
    prisma.report.count({
      where: { status: "OPEN" },
    }),
    prisma.report.findMany({
      where: { status: "OPEN" },
      orderBy: { createdAt: "desc" },
      take: 4,
      select: {
        id: true,
        targetType: true,
        reason: true,
        createdAt: true,
      },
    }),
    prisma.property.findMany({
      where: { status: "VERIFIED", deletedAt: null },
      orderBy: [{ reviewCount: "desc" }, { averageRating: "desc" }],
      take: 5,
      select: {
        id: true,
        slug: true,
        name: true,
        city: true,
        averageRating: true,
        reviewCount: true,
        minMonthlyPrice: true,
        roomUnits: {
          where: { deletedAt: null },
          select: { status: true },
        },
      },
    }),
  ]);

  let ownersCount = 0;
  let seekersCount = 0;
  let totalUsers = 0;
  for (const r of roleCounts) {
    totalUsers += r._count._all;
    if (r.role === "OWNER") ownersCount = r._count._all;
    else if (r.role === "SEEKER") seekersCount = r._count._all;
  }

  let totalRooms = 0;
  let occupiedRooms = 0;
  for (const r of roomStatusCounts) {
    totalRooms += r._count._all;
    if (r.status === "OCCUPIED") occupiedRooms += r._count._all;
  }
  const occupancyPct =
    totalRooms > 0 ? Math.min(100, Math.round((occupiedRooms / totalRooms) * 100)) : 0;

  let activeBookings = 0;
  let awaitingPaymentBookings = 0;
  for (const b of bookingStatusCounts) {
    if (b.status === "ACTIVE") activeBookings += b._count._all;
    else if (b.status === "APPROVED_AWAITING_PAYMENT") {
      awaitingPaymentBookings += b._count._all;
    }
  }

  interface SettlementRow {
    id: string;
    payer: string;
    propertyName: string;
    method: string;
    kind: PaymentRevenueKind;
    amount: number;
    fee: number;
    platformRevenue: number;
    at: string;
  }

  const settlements: SettlementRow[] = [];
  for (const p of verifiedPayments) {
    const breakdown = extractPaymentFeeFromRecord({
      amount: p.amount,
      baseAmount: p.baseAmount,
      feeRateBps: p.feeRateBps,
      feeAmount: p.feeAmount,
      netAmount: p.netAmount,
      midtransOrderId: p.midtransOrderId,
      reference: p.reference,
      method: p.method,
      bookingId: p.bookingId,
      invoiceId: p.invoiceId,
    });
    settlements.push({
      id: p.midtransOrderId || p.reference || p.id,
      payer:
        p.booking?.applicant?.fullName ||
        p.invoice?.tenant?.fullName ||
        p.recordedBy?.fullName ||
        p.booking?.applicant?.email ||
        p.invoice?.tenant?.email ||
        p.recordedBy?.email ||
        "—",
      propertyName:
        breakdown.kind === "SUBSCRIPTION"
          ? p.note || "Langganan NgeKos"
          : p.booking?.property?.name || p.invoice?.property?.name || "Kost",
      method: p.paymentType || (p.method === "MIDTRANS" ? "midtrans" : p.method.toLowerCase()),
      kind: breakdown.kind,
      amount: breakdown.grossAmount,
      fee: breakdown.feeAmount,
      platformRevenue: breakdown.platformRevenueAmount,
      at: (p.paidAt || p.settlementAt || p.createdAt).toISOString(),
    });
  }
  for (const inv of unlinkedPaidInvoices) {
    const amt = Math.max(0, Math.round(Number(inv.amount || 0)));
    settlements.push({
      id: inv.code || inv.id,
      payer: inv.tenant?.fullName || inv.tenant?.email || "—",
      propertyName: inv.property?.name || "Kost",
      method: "bank_transfer",
      kind: "INVOICE_MANUAL",
      amount: amt,
      fee: 0,
      platformRevenue: 0,
      at: (inv.paidAt || inv.createdAt).toISOString(),
    });
  }

  settlements.sort((a, b) => b.at.localeCompare(a.at));

  const grossRevenue = settlements.reduce((s, r) => s + r.amount, 0);
  const totalFee = settlements.reduce((s, r) => s + r.fee, 0);
  const subscriptionRevenue = settlements
    .filter((r) => r.kind === "SUBSCRIPTION")
    .reduce((s, r) => s + r.amount, 0);
  const platformRevenue = settlements.reduce((s, r) => s + r.platformRevenue, 0);

  const topProperties = topPropertiesRaw.map((p) => {
    const propRooms = p.roomUnits.length;
    const propOccupied = p.roomUnits.filter((u) => u.status === "OCCUPIED").length;
    const pct =
      propRooms > 0 ? Math.min(100, Math.round((propOccupied / propRooms) * 100)) : 0;
    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      city: p.city,
      averageRating: Number(p.averageRating || 0),
      reviewCount: p.reviewCount,
      minMonthlyPrice: Number(p.minMonthlyPrice || 0),
      totalRooms: propRooms,
      occupiedRooms: propOccupied,
      occupancyPct: pct,
    };
  });

  return successResponse({
    kpis: {
      grossRevenue,
      totalFee,
      subscriptionRevenue,
      platformRevenue,
      settledCount: settlements.length,
      activeBookings: activeBookings + awaitingPaymentBookings,
      awaitingPaymentBookings,
      occupancyPct,
      occupiedRooms,
      totalRooms,
      totalUsers,
      ownersCount,
      seekersCount,
    },
    queues: {
      pendingVerifications: pendingVerifCount,
      pendingPayouts: pendingPayoutAgg._count._all,
      pendingPayoutAmount: Number(pendingPayoutAgg._sum.amount || 0),
      pendingRefunds: pendingRefundCount,
      openReports: openReportsCount,
    },
    settlementTimeline: settlements.map((s) => ({
      amount: s.amount,
      fee: s.fee,
      at: s.at,
    })),
    recentTransactions: settlements.slice(0, 5),
    verificationQueue: pendingVerifications.map((v) => ({
      id: v.id,
      submittedAt: v.submittedAt.toISOString(),
      daysWaiting: Math.max(
        0,
        Math.floor((Date.now() - v.submittedAt.getTime()) / 86_400_000),
      ),
      propertyName: v.property?.name || "Kost",
      propertySlug: v.property?.slug || "",
      city: v.property?.city || "",
      ownerName:
        v.property?.owner?.fullName || v.property?.owner?.email || "Owner",
    })),
    openReportsList: openReports.map((r) => ({
      id: r.id,
      targetType: r.targetType,
      reason: r.reason,
      createdAt: r.createdAt.toISOString(),
    })),
    topProperties,
  });
});
