import { requireUser } from "@/server/auth";
import { successResponse, withApi } from "@/server/http";
import { prisma } from "@/lib/prisma";
import {
  extractPaymentFeeFromRecord,
  type PaymentRevenueKind,
} from "@/lib/platform-fee";

interface AdminPaymentRow {
  id: string;
  bookingId: string;
  payer: string;
  propertyName: string;
  method: string;
  kind: PaymentRevenueKind;
  baseAmount: number;
  amount: number;
  fee: number;
  status: "settlement" | "pending" | "expired" | "refund";
  at: string;
}

export const GET = withApi(async () => {
  await requireUser(["ADMIN"]);

  const [payments, invoices] = await Promise.all([
    prisma.payment.findMany({
      orderBy: { createdAt: "desc" },
      take: 250,
      select: {
        id: true,
        midtransOrderId: true,
        reference: true,
        status: true,
        amount: true,
        baseAmount: true,
        feeRateBps: true,
        feeAmount: true,
        netAmount: true,
        paymentType: true,
        method: true,
        bookingId: true,
        invoiceId: true,
        note: true,
        paidAt: true,
        createdAt: true,
        recordedBy: {
          select: { fullName: true, email: true },
        },
        booking: {
          select: {
            code: true,
            applicant: { select: { fullName: true, email: true } },
            property: { select: { name: true, slug: true } },
          },
        },
        invoice: {
          select: {
            code: true,
            tenant: { select: { fullName: true, email: true } },
            property: { select: { name: true, slug: true } },
          },
        },
      },
    }),
    prisma.invoice.findMany({
      where: { status: { in: ["PAID", "PENDING", "OVERDUE"] } },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        code: true,
        status: true,
        amount: true,
        paidAt: true,
        createdAt: true,
        tenant: { select: { fullName: true, email: true } },
        property: { select: { name: true, slug: true } },
        agreement: { select: { booking: { select: { code: true } } } },
      },
    }),
  ]);

  const rows: AdminPaymentRow[] = [];
  const seenIds = new Set<string>();

  for (const p of payments) {
    const txId = p.midtransOrderId || p.reference || p.id;
    seenIds.add(txId);
    if (p.invoice?.code) seenIds.add(p.invoice.code);

    let st: "settlement" | "pending" | "expired" | "refund" = "pending";
    if (p.status === "VERIFIED") st = "settlement";
    else if (p.status === "FAILED") st = "expired";
    else if (p.status === "REFUNDED") st = "refund";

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

    const payer =
      p.booking?.applicant?.fullName ||
      p.invoice?.tenant?.fullName ||
      p.recordedBy?.fullName ||
      p.booking?.applicant?.email ||
      p.invoice?.tenant?.email ||
      p.recordedBy?.email ||
      "Pengguna";

    const propName =
      breakdown.kind === "SUBSCRIPTION"
        ? p.note || "Langganan NgeKos"
        : p.booking?.property?.name || p.invoice?.property?.name || "Kost";

    rows.push({
      id: txId,
      bookingId:
        p.booking?.code || p.invoice?.code || p.bookingId || p.invoiceId || "-",
      payer,
      propertyName: propName,
      method: p.paymentType || (p.method === "MIDTRANS" ? "midtrans" : p.method.toLowerCase()),
      kind: breakdown.kind,
      baseAmount: breakdown.baseAmount,
      amount: breakdown.grossAmount,
      fee: breakdown.feeAmount,
      status: st,
      at: (p.paidAt || p.createdAt).toISOString(),
    });
  }

  // Unlinked invoices settled/issued off-platform: 0% platform service fee
  for (const inv of invoices) {
    const invId = inv.code || `INV-${inv.id.slice(0, 8)}`;
    if (seenIds.has(invId)) continue;

    let st: "settlement" | "pending" | "expired" | "refund" = "pending";
    if (inv.status === "PAID") st = "settlement";
    else if (inv.status === "OVERDUE") st = "expired";

    const amt = Math.max(0, Math.round(Number(inv.amount || 0)));

    rows.push({
      id: invId,
      bookingId: inv.agreement?.booking?.code || inv.code || "-",
      payer: inv.tenant?.fullName || inv.tenant?.email || "Penyewa",
      propertyName: inv.property?.name || "Kost",
      method: "bank_transfer",
      kind: "INVOICE_MANUAL",
      baseAmount: amt,
      amount: amt,
      fee: 0,
      status: st,
      at: (inv.paidAt || inv.createdAt).toISOString(),
    });
  }

  return successResponse(rows);
});
